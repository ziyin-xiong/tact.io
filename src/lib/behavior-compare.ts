// Behaviour of <BehaviorCompare>: plays the teachers' clip, then the students', and loops. Picking a step stays on it.
// Clips load only when the panel comes near the screen.

const HOLD = 1500; // ms on the last frame, so the outcomes can be read

type Clip = {
  el: HTMLElement;
  video: HTMLVideoElement;
  outcomes: { el: HTMLElement; at: number }[];
  stress: number[][] | null;
  gauges: { el: HTMLElement; value: HTMLElement }[];
};

class BehaviorCompare {
  private clips = new Map<string, Clip>();
  private task: string;
  private step = "teachers";
  private pinned = false; // the visitor picked a step: repeat it instead of moving on
  private playing: boolean;
  private visible = false;
  private timer = 0;
  private raf = 0;
  private playButton: HTMLButtonElement;
  private progress: HTMLElement;

  constructor(private root: HTMLElement) {
    this.playButton = root.querySelector("[data-bc-play]")!;
    this.progress = root.querySelector("[data-bc-progress]")!;
    for (const el of root.querySelectorAll<HTMLElement>("[data-bc-clip]")) {
      const clip: Clip = {
        el,
        video: el.querySelector("video")!,
        outcomes: [
          ...el.querySelectorAll<HTMLElement>("[data-bc-outcome]"),
        ].map((outcome) => ({
          el: outcome,
          at: Number(outcome.dataset.bcOutcome),
        })),
        stress: el.dataset.stress ? JSON.parse(el.dataset.stress) : null,
        gauges: [...el.querySelectorAll<HTMLElement>("[data-bc-gauge]")].map(
          (gauge) => ({
            el: gauge,
            value: gauge.querySelector("[data-bc-value]")!,
          }),
        ),
      };
      clip.video.addEventListener("ended", () => this.onEnded(clip));
      this.clips.set(el.dataset.bcClip!, clip);
    }

    const tasks = [
      ...root.querySelectorAll<HTMLButtonElement>("[data-bc-task]"),
    ];
    this.task = tasks[0].dataset.bcTask!;
    for (const button of tasks)
      button.addEventListener("click", () => {
        this.pinned = false;
        this.start(button.dataset.bcTask!, "teachers");
      });
    for (const button of root.querySelectorAll<HTMLButtonElement>(
      "[data-bc-step]",
    ))
      button.addEventListener("click", () => {
        this.pinned = true;
        this.start(this.task, button.dataset.bcStep!);
      });
    this.playButton.addEventListener("click", () => {
      this.playing = !this.playing;
      this.sync();
    });

    this.playing = !window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    new IntersectionObserver(
      ([entry]) => {
        this.visible = entry.isIntersecting;
        this.sync();
      },
      { threshold: 0.25 },
    ).observe(root.querySelector(".bc-stage")!);
    this.draw();
  }

  private get clip() {
    return this.clips.get(`${this.task}-${this.step}`)!;
  }

  private load({ video }: Clip) {
    if (video.src) return;
    video.poster = video.dataset.poster!;
    video.src = video.dataset.src!;
    video.preload = "auto";
    video.load();
  }

  /** Show a step from its first frame, and play it (picking something always plays). */
  private start(task: string, step: string, play = true) {
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.clip.video.pause();
    this.task = task;
    this.step = step;
    const { video } = this.clip;
    this.load(this.clip);
    video.currentTime = 0;

    const id = `${task}-${step}`;
    for (const [name, { el }] of this.clips) el.hidden = name !== id;
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-bc-look]"))
      el.hidden = el.dataset.bcLook !== id;
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-bc-note]"))
      el.hidden = el.dataset.bcNote !== task;
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-bc-task]"))
      el.setAttribute("aria-pressed", String(el.dataset.bcTask === task));
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-bc-step]"))
      el.setAttribute("aria-pressed", String(el.dataset.bcStep === step));
    if (play) this.playing = true;
    this.sync();
  }

  private onEnded(clip: Clip) {
    if (clip !== this.clip) return;
    this.draw();
    if (this.playing) this.timer = window.setTimeout(() => this.next(), HOLD);
  }

  private next() {
    this.start(
      this.task,
      this.pinned
        ? this.step
        : this.step === "teachers"
          ? "students"
          : "teachers",
    );
  }

  /** Make the video follow `playing` and `visible`. */
  private sync() {
    const { video } = this.clip;
    this.root.dataset.playing = String(this.playing);
    this.playButton.setAttribute("aria-label", this.playing ? "Pause" : "Play");
    window.clearTimeout(this.timer);
    this.timer = 0;
    if (this.playing && this.visible) {
      this.load(this.clip);
      const other = this.clips.get(
        `${this.task}-${this.step === "teachers" ? "students" : "teachers"}`,
      )!;
      this.load(other); // the next step starts without a wait
      if (video.ended)
        this.timer = window.setTimeout(() => this.next(), HOLD / 2);
      // A play() cut short by a quick task change rejects; the new clip is already starting.
      else video.play().catch(() => undefined);
    } else video.pause();
    this.draw();
  }

  /** Outcomes, stress bars and progress at the current frame, again on every frame while playing. */
  private draw() {
    window.cancelAnimationFrame(this.raf);
    const { video, outcomes, stress, gauges } = this.clip;
    const t = video.currentTime;
    for (const { el, at } of outcomes)
      el.dataset.done = String(video.ended || t >= at);
    this.progress.style.setProperty(
      "--progress",
      String(video.duration ? t / video.duration : 0),
    );
    stress?.forEach((frames, k) => {
      const now = Math.min(frames.length - 1, Math.floor(t * 30));
      gauges[k].el.style.setProperty("--stress", `${frames[now]}%`);
      const peak = `${Math.max(...frames.slice(0, now + 1))}%`;
      gauges[k].el.style.setProperty("--peak", peak);
      gauges[k].value.textContent = peak;
    });
    if (!video.paused && !video.ended)
      this.raf = window.requestAnimationFrame(() => this.draw());
  }
}

export function setupBehaviorCompare() {
  for (const root of document.querySelectorAll<HTMLElement>(
    "[data-behavior-compare]",
  )) {
    if (root.dataset.ready) continue;
    root.dataset.ready = "true";
    new BehaviorCompare(root);
  }
}
