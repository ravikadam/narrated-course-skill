"""Render a course.json to narrated MP3s with Kokoro, plus sentence timings and js/course.js.

usage: python tts.py course.json site/ [--only welcome,lesson-id,...]
Writes site/js/course.js, site/audio/<track>.mp3 and site/js/audio-timings.js.
Tracks: welcome, finale, <lesson id> (opening + scenes), <lesson id>-outro.
"""
import json, os, re, subprocess, sys, tempfile, types
import numpy as np, soundfile as sf

# shortcut: espeakng-loader's bundled data is broken on macOS, so the espeak fallback is replaced by a
# recorder; words it can't pronounce are printed at the end. Add a "pronounce" rule for each.
OOV = set()
class _NoFallback:
    def __init__(self, **_): pass
    def __call__(self, tok): OOV.add(tok.text); return (None, None)
sys.modules["misaki.espeak"] = types.SimpleNamespace(EspeakFallback=_NoFallback, EspeakG2P=None)
import misaki; misaki.espeak = sys.modules["misaki.espeak"]
from kokoro import KPipeline

SR = 24000
GAP_SENTENCE, GAP_SEGMENT, GAP_THINK = 0.32, 0.9, 1.4

def sentences(text):
    return [p for p in re.split(r"(?<=[.!?])\s+", text.strip()) if p]  # a lone "..." = thinking pause

def tracks(c):
    yield "welcome", [s["text"] for s in c["welcome"]["segments"]]
    yield "finale", [s["text"] for s in c["finale"]["segments"]]
    for l in c["lessons"]:
        yield l["id"], [l["opening"], *[s["text"] for s in l["scenes"]]]
        yield l["id"] + "-outro", [l["outro"]]

def main():
    src, site = sys.argv[1], sys.argv[2]
    only = set(sys.argv[sys.argv.index("--only") + 1].split(",")) if "--only" in sys.argv else None
    c = json.load(open(src))
    rules = [(re.compile(p), r) for p, r in [(r"\bwalkthrough\b", "walk-through"), (r"\bhalfword\b", "half-word"), (r"\bmicrocontroller(s?)\b", r"micro-controller\1"), (r"\boverwritten\b", "over-written"), *c.get("pronounce", [])]]
    def spoken(t):  # captions keep real names; the voice gets the spoken form
        for rx, r in rules: t = rx.sub(r, t)
        return t
    os.makedirs(os.path.join(site, "audio"), exist_ok=True); os.makedirs(os.path.join(site, "js"), exist_ok=True)
    with open(os.path.join(site, "js", "course.js"), "w") as f:
        f.write("window.Course=" + json.dumps(c, ensure_ascii=False) + ";\n")
    out_js = os.path.join(site, "js", "audio-timings.js")
    timings = json.loads(open(out_js).read().split("=", 1)[1].rstrip(";\n")) if os.path.exists(out_js) else {}
    pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    voice, speed = c.get("voice", "af_heart"), c.get("speed", 0.94)
    for name, segs in tracks(c):
        if only and name not in only: continue
        audio, segments, t = [], [], 0.0
        pad = lambda s: (audio.append(np.zeros(int(s * SR), np.float32)), s)[1]
        for si, seg in enumerate(segs):
            if si: t += pad(GAP_SEGMENT)
            start, sents = t, []
            for s in sentences(seg):
                if s.strip() == "...": t += pad(GAP_THINK); continue
                wav = np.concatenate([r.audio.numpy() for r in pipe(spoken(s), voice=voice, speed=speed) if r.audio is not None])
                sents.append([round(t, 2), round(t + len(wav) / SR, 2), s]); audio.append(wav); t += len(wav) / SR
                t += pad(GAP_SENTENCE)
            segments.append({"start": round(start, 2), "end": round(t, 2), "sentences": sents})
        with tempfile.NamedTemporaryFile(suffix=".wav") as f:
            sf.write(f.name, np.concatenate(audio), SR)
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f.name, "-ac", "1", "-codec:a", "libmp3lame",
                            "-b:a", "48k", os.path.join(site, "audio", name + ".mp3")], check=True)
        timings[name] = {"duration": round(t, 2), "segments": segments}
        print(f"{name}: {t:.0f}s", flush=True)
        with open(out_js, "w") as f:  # rewrite after each track so a crash keeps finished work
            f.write("window.CourseAudio=" + json.dumps(timings, separators=(",", ":")) + ";\n")
    if OOV: print("UNPRONOUNCED, add pronounce rules:", sorted(OOV))

if __name__ == "__main__":
    main()
