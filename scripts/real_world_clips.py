#!/usr/bin/env python3
"""Build the web clips of the real-robot peg-insertion trials (Real-World section of the page).

Input: the unzipped peg_rollouts folder, with one sub-folder per policy ("touch student", "objstate student", "P-RL") holding
the 30 iPhone recordings of that policy, named s<k>.MOV (success) or f<k>.MOV (failure).

Every clip is cropped around the red block, which stays still in each recording (the camera does not move), so the crop is
fixed per trial and taken from its first frames. Trials are trimmed to start 0.4 s before the robot starts moving (motion
onset: the first sustained jump of frame-to-frame change inside the crop). The iPhone videos are HLG HDR; they are read as
SDR BT.709, as in the paper figure, and every output is tagged BT.709. Audio and all metadata are dropped.

Writes, under the repository:
  src/assets/real/trials/<policy>-<nn>.mp4   every trial, 480x480, 30 fps (nn: order of recording within the policy)
  src/assets/real/mosaic-<policy>.mp4/.jpg   the 30 trials of one policy tiled 10x3 (successes first), synced at onset
  src/assets/real/featured-<policy>.mp4/.jpg the three trials of the paper figure, 120 fps, a common 3.4 s window
  src/assets/real/setup.jpg                  a full frame of the rig before the robot moves
  src/data/real-trials.json                  what the page needs: trials, mosaic layout and durations

Usage: python3 scripts/real_world_clips.py <peg_rollouts folder> [--scratch DIR]
Needs ffmpeg/ffprobe and numpy.
"""
import argparse, json, os, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(REPO, "src", "assets", "real")
DATA = os.path.join(REPO, "src", "data", "real-trials.json")
POLICIES = [("touch", "touch student"), ("obj", "objstate student"), ("prl", "P-RL")]
# The trials of the paper figure (Fig. real_world b) and their motion onset in the video (s), as in the paper.
FEATURED = {"touch": ("s12", 2.3), "obj": ("f8", 2.3), "prl": ("f22", 2.3)}
FEATURED_WINDOW = (-0.4, 3.0)  # seconds around onset
PRE_ROLL = 0.4  # seconds kept before onset in the trial clips and the mosaics
CROP = 600  # crop side (px of the 1920x1080 source); the block's bottom edge sits 60 px above the crop bottom
COLS, ROWS, TILE = 10, 3, 192
SDR = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
CLEAN = ["-an", "-sn", "-dn", "-map_metadata", "-1", "-map_chapters", "-1"]


def run(cmd):
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def creation_time(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format_tags=creation_time", "-of", "default=nw=1:nk=1", path],
                         capture_output=True, text=True).stdout.strip()
    return out


def analyse(path):
    """Block anchor (bottom-centre of the red block, source px), motion onset (s) and duration (s)."""
    fps, sc = 30, 4
    w, h = 1920 // sc, 1080 // sc
    raw = subprocess.run(["ffmpeg", "-v", "quiet", "-i", path, "-an", "-vf", f"fps={fps},scale={w}:{h}:flags=area",
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True).stdout
    a = np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3).astype(np.int16)
    anchors = []
    for f in a[:10]:
        r, g, b = f[..., 0], f[..., 1], f[..., 2]
        m = (r > 150) & (g < 110) & (b < 90) & (r - g > 80)
        m[:, : 500 // sc] = False
        ys, xs = np.nonzero(m)
        y1 = np.percentile(ys, 99.5)
        anchors.append((np.median(xs[ys > y1 - 80 / sc]) * sc, y1 * sc))
    cx, y1 = np.median(np.array(anchors), axis=0)
    x0, x1, y0, y2 = int((cx - 330) / sc), int((cx + 330) / sc), int((y1 - 560) / sc), int((y1 + 60) / sc)
    box = a[:, max(y0, 0):y2, max(x0, 0):x1].astype(float)
    motion = np.r_[np.zeros(3), np.abs(box[3:] - box[:-3]).mean(axis=(1, 2, 3))]
    thr = max(3.0, 2.0 * np.median(motion[3:30]))
    onset = 0.0  # a recording that starts while the robot already moves
    for k in range(6, len(motion) - 6):
        if motion[k] > thr and (motion[k + 1:k + 7] > 2.0).sum() >= 4:
            onset = (k - 3) / fps
            break
    return dict(cx=int(round(cx)), y1=int(round(y1)), onset=round(onset, 3), dur=round(len(a) / fps, 3))


def crop_filter(t):
    x = int(t["cx"] - CROP * 0.53) // 2 * 2
    y = int(t["y1"] + 60 - CROP) // 2 * 2
    return f"crop={CROP}:{CROP}:{x}:{y},scale={{s}}:{{s}}:in_color_matrix=bt709:out_color_matrix=bt709:flags=lanczos,format=yuv420p"


def master(t, scratch):
    """Trimmed, cropped, near-lossless 600x600 30 fps intermediate."""
    out = os.path.join(scratch, f"{t['id']}.mp4")
    if not os.path.exists(out):
        start = max(0.0, t["onset"] - PRE_ROLL)
        vf = "fps=30," + crop_filter(t).format(s=CROP)
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.3f}", "-i", t["path"], *CLEAN, "-map", "0:v:0", "-vf", vf,
             "-c:v", "libx264", "-preset", "fast", "-crf", "12", *SDR, out])
    return out


def encode_web(src, out, vf, crf, extra=()):
    run(["ffmpeg", "-v", "error", "-y", "-i", src, *CLEAN, "-map", "0:v:0", "-vf", vf, "-c:v", "libx264", "-preset", "slow",
         "-crf", str(crf), "-profile:v", "high", "-pix_fmt", "yuv420p", *SDR, *extra, "-movflags", "+faststart", out])


def poster(src, out, at=0.0, vf=None):
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{at:.3f}", "-i", src, "-frames:v", "1", *(["-vf", vf] if vf else []),
         "-q:v", "4", out])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root")
    ap.add_argument("--scratch", default=os.path.join(tempfile.gettempdir(), "tact-real-world"))
    args = ap.parse_args()
    os.makedirs(os.path.join(ASSETS, "trials"), exist_ok=True)
    os.makedirs(args.scratch, exist_ok=True)

    trials = []
    for pol, folder in POLICIES:
        d = os.path.join(args.root, folder)
        for f in sorted(os.listdir(d)):
            if f.endswith(".MOV") and not f.startswith("."):
                trials.append(dict(policy=pol, name=f[:-4], ok=f.startswith("s"), path=os.path.join(d, f)))
    print(f"{len(trials)} trials; analysing", flush=True)
    with ThreadPoolExecutor(12) as ex:
        for t, info, ct in zip(trials, ex.map(lambda t: analyse(t["path"]), trials), ex.map(lambda t: creation_time(t["path"]), trials)):
            t.update(info, ct=ct)
    for pol, _ in POLICIES:
        rs = sorted([t for t in trials if t["policy"] == pol], key=lambda t: t["ct"])
        for n, t in enumerate(rs, 1):
            t["n"] = n
            t["id"] = f"{pol}-{n:02d}"
            t["len"] = round(t["dur"] - max(0.0, t["onset"] - PRE_ROLL), 3)

    print("masters", flush=True)
    with ThreadPoolExecutor(8) as ex:
        masters = dict(zip([t["id"] for t in trials], ex.map(lambda t: master(t, args.scratch), trials)))

    print("trial clips", flush=True)
    with ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda t: encode_web(masters[t["id"]], os.path.join(ASSETS, "trials", f"{t['id']}.mp4"),
                                         "scale=480:480:flags=lanczos", 25), trials))

    span = max(t["len"] for t in trials)
    print(f"mosaics ({span:.2f} s)", flush=True)
    layout = {}
    for pol, _ in POLICIES:
        rs = sorted([t for t in trials if t["policy"] == pol], key=lambda t: (not t["ok"], t["n"]))
        layout[pol] = rs
        inputs, chains = [], []
        for i, t in enumerate(rs):
            inputs += ["-i", masters[t["id"]]]
            chains.append(f"[{i}:v]scale={TILE}:{TILE}:flags=lanczos,tpad=stop_mode=clone:stop_duration={span:.3f},"
                          f"trim=duration={span:.3f},setpts=PTS-STARTPTS[v{i}]")
        grid = "|".join(f"{(i % COLS) * TILE}_{(i // COLS) * TILE}" for i in range(len(rs)))
        fc = ";".join(chains) + ";" + "".join(f"[v{i}]" for i in range(len(rs))) + f"xstack=inputs={len(rs)}:layout={grid}[out]"
        tmp = os.path.join(args.scratch, f"mosaic-{pol}.mp4")
        run(["ffmpeg", "-v", "error", "-y", *inputs, "-filter_complex", fc, "-map", "[out]", "-c:v", "libx264", "-preset", "fast",
             "-crf", "12", *SDR, tmp])
        out = os.path.join(ASSETS, f"mosaic-{pol}.mp4")
        encode_web(tmp, out, "format=yuv420p", 26, ["-g", "60"])
        poster(out, os.path.join(ASSETS, f"mosaic-{pol}.jpg"))

    print("featured", flush=True)
    a, b = FEATURED_WINDOW
    for pol, (name, onset) in FEATURED.items():
        t = next(t for t in trials if t["policy"] == pol and t["name"] == name)
        start, length = onset + a, b - a
        vf = crop_filter(t).format(s=CROP) + f",tpad=stop_mode=clone:stop_duration={length:.3f},trim=duration={length:.3f}"
        out = os.path.join(ASSETS, f"featured-{pol}.mp4")
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{start:.3f}", "-i", t["path"], *CLEAN, "-map", "0:v:0", "-vf", vf,
             "-r", "120", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-profile:v", "high", "-pix_fmt", "yuv420p", *SDR,
             "-g", "120", "-movflags", "+faststart", out])
        poster(out, os.path.join(ASSETS, f"featured-{pol}.jpg"))
        t["featured"] = True

    s = next(t for t in trials if t["policy"] == "touch" and t["name"] == FEATURED["touch"][0])
    poster(s["path"], os.path.join(ASSETS, "setup.jpg"), at=1.0,
           vf="scale=1600:900:in_color_matrix=bt709:out_color_matrix=bt709:flags=lanczos")

    meta = dict(
        mosaic=dict(cols=COLS, rows=ROWS, duration=round(span, 3), preRoll=PRE_ROLL),
        featured=dict(window=list(FEATURED_WINDOW), trials={p: next(t["id"] for t in trials if t["policy"] == p and t["name"] == n)
                                                            for p, (n, _) in FEATURED.items()}),
        policies={pol: [dict(id=t["id"], n=t["n"], ok=t["ok"], len=t["len"]) for t in layout[pol]] for pol, _ in POLICIES},
    )
    with open(DATA, "w") as f:
        json.dump(meta, f, indent=1)
        f.write("\n")
    for pol, _ in POLICIES:
        print(pol, sum(t["ok"] for t in layout[pol]), "/", len(layout[pol]))


if __name__ == "__main__":
    sys.exit(main())
