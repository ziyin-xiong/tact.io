#!/usr/bin/env python3
"""Build the zoomed-in behaviour clips of the "Learned Behaviors" section from the demo video's rendered panels.

Input: the comparison folder of the demo video (compose_compare.py, plan_full.json and the Blender frames full/<panel>/f*.png);
plan_gear.json there adds Gear Assembly, which is not in the demo video. Only the tasks of the given plan are rebuilt.
Each segment of the plan (<task>_T: the two teachers, <task>_S: the three proprioceptive policies) becomes one clip with
its panels side by side, so they always play in sync. No text is drawn into the clips: labels, outcomes and the egg's stress
bar are drawn by the page.

Writes, under the repository:
  src/assets/behaviors/<task>-<teachers|students>.mp4/.jpg   1536x864, 30 fps, and its first frame
  src/data/behaviors.json    seconds per clip, when the outcome shows (per panel if they differ), the slow-motion factor and, for the Fragile Shell,
                             each egg's peak stress as a percentage of its breaking stress, per frame

Usage: python3 scripts/behavior_clips.py <comparison folder> [--plan plan_gear.json] [--jobs N]
Needs ffmpeg, numpy and Pillow.
"""
import argparse, json, os, subprocess, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image

REPO = Path(__file__).resolve().parent.parent
ASSETS = REPO / "src" / "assets" / "behaviors"
DATA = REPO / "src" / "data" / "behaviors.json"
TASKS = {"peg": "peg", "gear": "gear", "tongs": "tongs", "syringe": "syringe", "shell": "shell", "feel": "texture"}  # plan id -> site id
W, H, GUTTER = 1920, 1080, 12
OUT = (1536, 864)


def build(job):
    folder, seg, fps = job
    sys.path.insert(0, str(folder))
    from compose_compare import load_panel, xray

    task, kind = seg["id"].rsplit("_", 1)
    name = f"{TASKS[task]}-{'teachers' if kind == 'T' else 'students'}"
    panels = seg["panels"]
    pw = (W - (len(panels) - 1) * GUTTER) // len(panels)
    files = [sorted((folder / p["frames"]).glob("f*.png")) for p in panels]
    n = len(files[0])
    assert n and all(len(f) == n for f in files), f"{name}: panel lengths {[len(f) for f in files]}"
    video = subprocess.Popen(
        ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{OUT[0]}x{OUT[1]}", "-r", str(fps),
         "-i", "-", "-threads", "2", "-c:v", "libx264", "-preset", "slow", "-crf", "23", "-profile:v", "high",
         "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
         "-map_metadata", "-1", "-movflags", "+faststart", str(ASSETS / f"{name}.mp4")], stdin=subprocess.PIPE)
    for k in range(n):
        img = np.full((H, W, 3), 255.0, np.float32)
        for i, (p, fs) in enumerate(zip(panels, files)):
            im = load_panel(fs[k], pw)
            if p.get("xray"):  # the egg shows through the fingers that hide it
                im = xray(im, fs[k].parent, int(fs[k].stem[1:]))
            img[:, i * (pw + GUTTER):i * (pw + GUTTER) + pw] = im
        frame = Image.fromarray(np.clip(img + 0.5, 0, 255).astype(np.uint8)).resize(OUT, Image.LANCZOS)
        if k == 0:
            frame.save(ASSETS / f"{name}.jpg", quality=82, optimize=True)
        video.stdin.write(frame.tobytes())
    video.stdin.close()
    assert video.wait() == 0, name
    info = {"seconds": round(n / fps, 3), "outcomeAt": [p["tag_from_s"] for p in panels] if "tag_from_s" in panels[0] else round(seg["tag_from_s"], 2), "speed": seg["speed"]}
    if panels[0].get("gauge"):
        info["stress"] = [[round(100 * float((f.parent / "stress" / f"{f.stem}.txt").read_text())) for f in fs] for fs in files]
    return TASKS[task], "teachers" if kind == "T" else "students", info


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", type=Path)
    ap.add_argument("--plan", default="plan_full.json")
    ap.add_argument("--jobs", type=int, default=4)
    args = ap.parse_args()
    folder = args.folder.resolve()
    plan = json.loads((folder / args.plan).read_text())
    ASSETS.mkdir(parents=True, exist_ok=True)
    data = json.loads(DATA.read_text()) if DATA.exists() else {}
    with ProcessPoolExecutor(args.jobs) as pool:
        for task, kind, info in pool.map(build, [(folder, s, plan["fps"]) for s in plan["segments"]]):
            data.setdefault(task, {})[kind] = info
            print(task, kind, info["seconds"], "s", flush=True)
    DATA.write_text(json.dumps(data, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    os.nice(10)
    main()
