// Behaviour of <RealWorld>: the chart's first-view animation, the three synced rollouts, and the trial mosaics
// with their lightbox. Every root is set up once (data-rw-ready), also after Astro page swaps.

const reduceMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ready = (el: HTMLElement) => {
  if (el.dataset.rwReady) return false;
  el.dataset.rwReady = "true";
  return true;
};

/* ---------------- summary chart: bars grow the first time they are seen ---------------- */

function setupIntro(root: HTMLElement) {
  if (reduceMotion() || !("IntersectionObserver" in window)) {
    root.dataset.intro = "done";
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          root.dataset.intro = "run";
          window.setTimeout(() => (root.dataset.intro = "done"), 2200);
        }),
      );
    },
    { rootMargin: "0px 0px -18% 0px", threshold: 0.25 },
  );
  observer.observe(root);
}

/* ---------------- compare: three rollouts on one clock ---------------- */

type Segment = {
  el: HTMLElement;
  from: number;
  to: number;
  label: string;
  kind: string;
};
type Row = {
  el: HTMLElement;
  video: HTMLVideoElement;
  track: HTMLElement;
  playhead: HTMLElement;
  now: HTMLElement;
  outcomeAt: number;
  segments: Segment[];
};

const MINUS = "\u2212";
const fmt = (t: number) => (t < -0.004 ? MINUS : "+") + Math.abs(t).toFixed(2);

class Compare {
  private rows: Row[];
  private master: HTMLVideoElement;
  private from: number;
  private to: number;
  private rate = 0.5;
  private playing = false;
  private userPaused = false;
  private visible = false;
  private raf = 0;
  private loopTimer = 0;
  private playBtn: HTMLButtonElement;
  private clock: HTMLElement;

  constructor(private root: HTMLElement) {
    this.from = Number(root.dataset.from);
    this.to = Number(root.dataset.to);
    this.playBtn = root.querySelector("[data-play]")!;
    this.clock = root.querySelector("[data-clock]")!;
    this.rows = [...root.querySelectorAll<HTMLElement>("[data-row]")].map(
      (el) => ({
        el,
        video: el.querySelector("video")!,
        track: el.querySelector("[data-track]")!,
        playhead: el.querySelector("[data-playhead]")!,
        now: el.querySelector("[data-phase-now]")!,
        outcomeAt: Number(el.dataset.outcomeAt),
        segments: [...el.querySelectorAll<HTMLElement>(".rw-segment")].map(
          (s) => ({
            el: s,
            from: Number(s.dataset.from),
            to: Number(s.dataset.to),
            label: s.dataset.label ?? "",
            kind: s.dataset.kind ?? "",
          }),
        ),
      }),
    );
    this.master = this.rows[0].video;
    for (const { video } of this.rows) {
      video.defaultPlaybackRate = this.rate;
      video.playbackRate = this.rate;
    }

    this.playBtn.addEventListener("click", () => {
      if (this.playing) {
        this.userPaused = true;
        this.pause();
      } else {
        this.userPaused = false;
        if (
          this.master.ended ||
          this.master.currentTime >= this.master.duration - 0.02
        )
          this.seek(this.from);
        this.play();
      }
    });
    root.querySelector("[data-restart]")!.addEventListener("click", () => {
      this.userPaused = false;
      this.seek(this.from);
      this.play();
    });
    for (const btn of root.querySelectorAll<HTMLButtonElement>("[data-rate]")) {
      btn.addEventListener("click", () =>
        this.setRate(Number(btn.dataset.rate), btn),
      );
    }
    this.master.addEventListener("ended", () => this.onEnded());
    this.master.addEventListener("loadedmetadata", () => this.render());
    for (const row of this.rows) this.setupTrack(row);

    if (!reduceMotion() && "IntersectionObserver" in window) {
      new IntersectionObserver(
        (entries) => {
          this.visible = entries.some((e) => e.isIntersecting);
          if (this.visible && !this.userPaused) this.play();
          else if (!this.visible && this.playing) this.pause();
        },
        // Low, since on phones the three clips stack into a column taller than the screen.
        { threshold: 0.15 },
      ).observe(root);
    }
    this.render();
  }

  /** Seconds from motion onset of the master clip. */
  private get t() {
    return this.master.currentTime + this.from;
  }

  private play() {
    window.clearTimeout(this.loopTimer);
    this.playing = true;
    this.root.dataset.playing = "true";
    this.playBtn.setAttribute("aria-label", "Pause");
    for (const { video } of this.rows) {
      video.playbackRate = this.rate;
      void video.play().catch(() => {});
    }
    cancelAnimationFrame(this.raf);
    const step = () => {
      this.sync();
      this.render();
      if (this.playing) this.raf = requestAnimationFrame(step);
    };
    this.raf = requestAnimationFrame(step);
  }

  private pause() {
    window.clearTimeout(this.loopTimer);
    this.playing = false;
    this.root.dataset.playing = "false";
    this.playBtn.setAttribute("aria-label", "Play");
    cancelAnimationFrame(this.raf);
    for (const { video } of this.rows) video.pause();
    this.sync(true);
    this.render();
  }

  private seek(t: number) {
    const x = Math.min(Math.max(t, this.from), this.to) - this.from;
    for (const { video } of this.rows) video.currentTime = x;
    this.render(t);
  }

  // Keeps the other clips on the first one's clock (re-seeking only when they drift visibly).
  private sync(exact = false) {
    const t = this.master.currentTime;
    for (const { video } of this.rows.slice(1)) {
      if (video.ended && this.master.ended) continue;
      if (Math.abs(video.currentTime - t) > (exact ? 0.01 : 0.08))
        video.currentTime = t;
    }
  }

  // Holds the end for a moment, then starts over.
  private onEnded() {
    if (!this.playing) return;
    this.render();
    window.clearTimeout(this.loopTimer);
    this.loopTimer = window.setTimeout(() => {
      if (!this.playing) return;
      this.seek(this.from);
      this.play();
    }, 1200);
  }

  private setRate(rate: number, btn: HTMLButtonElement) {
    this.rate = rate;
    for (const b of this.root.querySelectorAll("[data-rate]"))
      b.setAttribute("aria-pressed", String(b === btn));
    for (const { video } of this.rows) {
      video.defaultPlaybackRate = rate;
      video.playbackRate = rate;
    }
  }

  private render(at?: number) {
    const t = at ?? this.t;
    const frac =
      (Math.min(Math.max(t, this.from), this.to) - this.from) /
      (this.to - this.from);
    this.clock.textContent = fmt(t);
    for (const row of this.rows) {
      row.playhead.style.left = `${frac * 100}%`;
      const i = row.segments.findIndex(
        (s, k) => t < s.to || k === row.segments.length - 1,
      );
      row.segments.forEach((s, k) => {
        s.el.dataset.active = String(k === i);
        s.el.dataset.past = String(k < i);
      });
      const seg = row.segments[i];
      if (row.now.textContent !== seg.label) row.now.textContent = seg.label;
      row.now.style.setProperty("--now", `var(--seg-${seg.kind})`);
      row.el.dataset.done = String(t >= row.outcomeAt - 1e-3);
      row.track.setAttribute("aria-valuenow", t.toFixed(2));
      row.track.setAttribute(
        "aria-valuetext",
        `${fmt(t)} s from motion onset: ${seg.label}`,
      );
    }
  }

  private setupTrack(row: Row) {
    const { track } = row;
    let wasPlaying = false;
    const at = (e: PointerEvent) => {
      const r = track.getBoundingClientRect();
      return (
        this.from +
        Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1) *
          (this.to - this.from)
      );
    };
    track.addEventListener("pointerdown", (e) => {
      track.setPointerCapture(e.pointerId);
      wasPlaying = this.playing;
      if (this.playing) this.pause();
      this.seek(at(e));
    });
    track.addEventListener("pointermove", (e) => {
      if (track.hasPointerCapture(e.pointerId)) this.seek(at(e));
    });
    const release = (e: PointerEvent) => {
      if (!track.hasPointerCapture(e.pointerId)) return;
      track.releasePointerCapture(e.pointerId);
      if (wasPlaying) this.play();
    };
    track.addEventListener("pointerup", release);
    track.addEventListener("pointercancel", release);
    track.addEventListener("keydown", (e) => {
      const step = e.shiftKey ? 0.5 : 0.05;
      let t: number | null = null;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") t = this.t - step;
      else if (e.key === "ArrowRight" || e.key === "ArrowUp") t = this.t + step;
      else if (e.key === "Home") t = this.from;
      else if (e.key === "End") t = this.to;
      if (t === null) return;
      e.preventDefault();
      if (this.playing) {
        this.userPaused = true;
        this.pause();
      }
      this.seek(t);
    });
  }
}

/* ---------------- trials: mosaics, filter and lightbox ---------------- */

class Trials {
  private mosaics: HTMLVideoElement[];
  private visible = new Set<HTMLVideoElement>();
  private autoplay: boolean;
  private playAll: HTMLButtonElement;
  private dialog: HTMLDialogElement;
  private lbVideo: HTMLVideoElement;
  private lbRate = 1;
  private list: HTMLElement[] = [];
  private index = 0;

  constructor(private root: HTMLElement) {
    this.mosaics = [
      ...root.querySelectorAll<HTMLVideoElement>("[data-mosaic]"),
    ];
    this.playAll = root.querySelector("[data-play-all]")!;
    this.dialog = root.querySelector("[data-lightbox]")!;
    this.lbVideo = this.dialog.querySelector("[data-lb-video]")!;
    this.autoplay = !reduceMotion();
    this.updatePlayAll();

    this.playAll.addEventListener("click", () => {
      this.autoplay = !this.autoplay;
      this.updatePlayAll();
      if (this.autoplay) for (const v of this.visible) this.start(v);
      else for (const v of this.mosaics) v.pause();
    });

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const v = e.target as HTMLVideoElement;
            if (e.isIntersecting) {
              this.visible.add(v);
              if (this.autoplay && !this.dialog.open) this.start(v);
            } else {
              this.visible.delete(v);
              v.pause();
            }
          }
        },
        { rootMargin: "120px 0px", threshold: 0 },
      );
      for (const v of this.mosaics) observer.observe(v);
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>(
      "[data-filter-btn]",
    )) {
      btn.addEventListener("click", () => {
        root.dataset.filter = btn.dataset.filterBtn;
        for (const b of root.querySelectorAll("[data-filter-btn]"))
          b.setAttribute("aria-pressed", String(b === btn));
      });
    }

    for (const cell of root.querySelectorAll<HTMLElement>(".rw-cell")) {
      cell.addEventListener("click", () => this.open(cell));
    }
    this.dialog
      .querySelector("[data-lb-close]")!
      .addEventListener("click", () => this.dialog.close());
    this.dialog
      .querySelector("[data-lb-prev]")!
      .addEventListener("click", () => this.move(-1));
    this.dialog
      .querySelector("[data-lb-next]")!
      .addEventListener("click", () => this.move(1));
    for (const btn of this.dialog.querySelectorAll<HTMLButtonElement>(
      "[data-lb-rate]",
    )) {
      btn.addEventListener("click", () => {
        this.lbRate = Number(btn.dataset.lbRate);
        this.lbVideo.playbackRate = this.lbRate;
        for (const b of this.dialog.querySelectorAll("[data-lb-rate]"))
          b.setAttribute("aria-pressed", String(b === btn));
      });
    }
    // A click on the backdrop (the dialog element itself, outside the card) closes it.
    this.dialog.addEventListener("click", (e) => {
      if (e.target === this.dialog) this.dialog.close();
    });
    this.dialog.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") this.move(-1);
      else if (e.key === "ArrowRight") this.move(1);
      else return;
      e.preventDefault();
    });
    this.dialog.addEventListener("close", () => {
      this.lbVideo.pause();
      this.lbVideo.removeAttribute("src");
      this.lbVideo.load();
      if (this.autoplay) for (const v of this.visible) this.start(v);
    });
  }

  // Starts a mosaic on the clock of one already playing, so the three policies stay in step.
  private start(v: HTMLVideoElement) {
    if (v.preload === "none") v.preload = "auto";
    const other = this.mosaics.find((m) => m !== v && !m.paused);
    if (other && Number.isFinite(other.currentTime))
      v.currentTime = other.currentTime;
    void v.play().catch(() => {});
  }

  private updatePlayAll() {
    this.playAll.dataset.playing = String(this.autoplay);
    this.playAll.querySelector("[data-play-all-label]")!.textContent = this
      .autoplay
      ? "Pause all"
      : "Play all";
  }

  private open(cell: HTMLElement) {
    const filter = this.root.dataset.filter;
    const band = cell.closest<HTMLElement>(".rw-band")!;
    this.list = [...band.querySelectorAll<HTMLElement>(".rw-cell")].filter(
      (c) =>
        c === cell ||
        filter === "all" ||
        (filter === "ok") === (c.dataset.ok === "true"),
    );
    this.index = this.list.indexOf(cell);
    const card = this.dialog.querySelector<HTMLElement>(".rw-lb-card")!;
    card.style.cssText = band.style.cssText;
    for (const v of this.mosaics) v.pause();
    this.show();
    if (!this.dialog.open) this.dialog.showModal();
  }

  private move(d: number) {
    if (!this.list.length) return;
    this.index = (this.index + d + this.list.length) % this.list.length;
    this.show();
  }

  private show() {
    const cell = this.list[this.index];
    const ok = cell.dataset.ok === "true";
    this.dialog.querySelector("[data-lb-policy]")!.textContent =
      cell.dataset.policy ?? "";
    this.dialog.querySelector("[data-lb-title]")!.textContent =
      `Trial ${cell.dataset.n} of ${cell.dataset.total}`;
    const result = this.dialog.querySelector<HTMLElement>("[data-lb-result]")!;
    result.textContent = ok ? "Success" : "Failure";
    result.dataset.ok = String(ok);
    this.lbVideo.src = cell.dataset.src ?? "";
    this.lbVideo.playbackRate = this.lbRate;
    this.lbVideo.defaultPlaybackRate = this.lbRate;
    void this.lbVideo.play().catch(() => {});
  }
}

export function initRealWorld() {
  for (const el of document.querySelectorAll<HTMLElement>("[data-rw-summary]"))
    if (ready(el)) setupIntro(el);
  for (const el of document.querySelectorAll<HTMLElement>("[data-rw-compare]"))
    if (ready(el)) new Compare(el);
  for (const el of document.querySelectorAll<HTMLElement>("[data-rw-trials]"))
    if (ready(el)) new Trials(el);
}
