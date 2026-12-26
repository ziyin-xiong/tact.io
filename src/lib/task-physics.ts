// Client side of <TaskPhysics>: plays the active task's clip while it is on screen, shows each object's outcome at the
// moment it happens, and links the objects in the clip to their marks on the training range.

export function initTaskPhysics() {
  const reduceMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;

  for (const root of document.querySelectorAll<HTMLElement>(
    "[data-task-physics]",
  )) {
    if (root.dataset.tpReady) continue;
    root.dataset.tpReady = "true";

    const video = root.querySelector<HTMLVideoElement>("video")!;
    const toggle = root.querySelector<HTMLButtonElement>("[data-toggle]")!;
    const detail = root.querySelector<HTMLElement>("[data-detail-text]")!;
    const items = Array.from(
      root.querySelectorAll<HTMLButtonElement>("[data-item]"),
    );
    const marks = Array.from(root.querySelectorAll<HTMLElement>("[data-mark]"));
    const caption = root.closest<HTMLElement>("[data-caption]");
    const summary = detail.textContent ?? "";

    let inView = false;
    let paused = reduceMotion;
    let frame = 0;

    /* ---- outcomes ---- */
    const reveal = () => {
      for (const item of items) {
        const at = Number(item.dataset.at ?? 0);
        const on = String(!video.played.length || video.currentTime >= at);
        if (item.dataset.on !== on) item.dataset.on = on;
      }
    };
    const tick = () => {
      reveal();
      frame = window.requestAnimationFrame(tick);
    };

    /* ---- playback ---- */
    const update = () => {
      const active = !caption || caption.dataset.active === "true";
      const play = active && inView && !paused;
      window.cancelAnimationFrame(frame);
      if (play) {
        video.play().catch(() => {});
        frame = window.requestAnimationFrame(tick);
      } else {
        video.pause();
        // Start from the beginning when the reader comes back to this task.
        if (!active && video.currentTime) video.currentTime = 0;
      }
      root.dataset.paused = String(paused);
      toggle.setAttribute("aria-label", paused ? "Play clip" : "Pause clip");
    };
    toggle.addEventListener("click", () => {
      paused = !paused;
      update();
    });
    if (caption)
      new MutationObserver(update).observe(caption, {
        attributes: true,
        attributeFilter: ["data-active"],
      });
    new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.intersectionRatio >= 0.4);
        update();
      },
      { threshold: [0, 0.4] },
    ).observe(video);

    /* ---- objects <-> range ---- */
    let selected = -1;
    const show = (index: number) => {
      root.dataset.focus = String(index >= 0);
      items.forEach((item, i) => {
        item.dataset.current = String(i === index);
        item.setAttribute("aria-pressed", String(i === selected));
      });
      for (const mark of marks)
        mark.dataset.current = String(Number(mark.dataset.mark) === index);
      detail.textContent =
        index >= 0 ? (items[index].dataset.detail ?? "") : summary;
    };
    items.forEach((item, i) => {
      item.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse") show(i);
      });
      item.addEventListener("focus", () => {
        if (item.matches(":focus-visible")) show(i);
      });
      item.addEventListener("click", () => {
        selected = selected === i ? -1 : i;
        show(selected);
      });
      item.addEventListener("blur", () => show(selected));
    });
    root
      .querySelector("[data-stage]")!
      .addEventListener("pointerleave", (event) => {
        if ((event as PointerEvent).pointerType === "mouse") show(selected);
      });

    update();
  }
}
