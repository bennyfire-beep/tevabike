#!/usr/bin/env bash
# usage: render.sh clips_dir talk_stems.mp3 extra_stems.mp3 out.mp4   (PY = python with numpy, fonttools, brotli). Clips are found as *IMG_<number>.*
set -euo pipefail
D=$(cd "$(dirname "$0")" && pwd); PY=${PY:-python3}; W=${W:-$(mktemp -d)}; mkdir -p "$W"
"$PY" - "$D" "$1" "$W" <<'P'
import glob, json, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from fontTools.ttLib import TTFont
D, C, W = sys.argv[1:]
for s in ("hebrew", "latin"):
    f = TTFont(f"{D}/../../scripts/assets/heebo/heebo-{s}-900-normal.woff2"); f.flavor = None; f.save(f"{W}/{s}.ttf")
e = json.load(open(f"{D}/edit.json")); V = e["voices"]; src = json.load(open(f"{D}/captions.src.json"))
json.dump([[[w, round(a+v["at"]-v["in"], 3), round(b+v["at"]-v["in"], 3)] for w, a, b in p] for v in V for p in src[v["clip"]] if v["in"] <= p[0][1] and p[-1][2] <= v["out"]], open(f"{W}/captions.json", "w"), ensure_ascii=False)
seg = e["shots"]
pos, jobs = 0, []
for k, (c, i, d, *z) in enumerate(seg):                     # whole frames on a common clock, so nothing drifts
    a, b = round(pos*30), round((pos+d)*30); pos += d; jobs.append((k, c, i, b-a, z[0] if z else None))
main = len(jobs); jobs += [(50+k, c, i, round(d*30), None) for k, (c, i, at, d) in enumerate(e["broll"])]
def cut(j):
    k, c, i, n, z = j; p = glob.glob(f"{C}/*IMG_{c}.*")[0]
    hdr = "arib" in subprocess.run(["ffprobe","-v","error","-select_streams","v:0","-show_entries","stream=color_transfer","-of","csv=p=0",p], capture_output=True, text=True).stdout
    tm = "zscale=w=1080:h=1920:t=linear:npl=250,format=gbrpf32le,zscale=p=bt709,tonemap=mobius:desat=0,zscale=t=bt709:m=bt709:r=tv," if hdr else "scale=1080:1920:flags=lanczos," + ("eq=gamma=1.13," if c == "2848" else "")
    crop = f"crop=iw/{z[0]}:ih/{z[0]}:iw*{z[1]}:ih*{z[2]}," if z else ""     # optional [zoom, left, top]: closer on the rider
    subprocess.run(["ffmpeg","-v","error","-y","-ss",f"{i:.3f}","-i",p,"-map","0:v:0","-vf",f"fps=30,{crop}{tm}setsar=1,tpad=stop_mode=clone:stop=5,format=yuv420p","-frames:v",str(n),"-c:v","libx264","-preset","ultrafast","-crf","12","-threads","2",f"{W}/s{k:02d}.mp4"], check=True)
    dur = n/30
    subprocess.run(["ffmpeg","-v","error","-y","-ss",f"{i:.3f}","-i",p,"-map","0:a:0","-af",f"aresample=48000,apad,atrim=0:{dur},afade=t=in:d=0.02,afade=t=out:st={dur-.03}:d=0.03","-ac","2",f"{W}/s{k:02d}.wav"], check=True)
with ThreadPoolExecutor(3) as x: list(x.map(cut, jobs))
for ext in ("mp4", "wav"): open(f"{W}/{ext}.txt", "w").write("".join(f"file 's{j[0]:02d}.{ext}'\n" for j in jobs[:main]))
B = e["broll"]; f = []; last = "0:v"                    # riding shots melt in and out over the talk
for k, (c, i, at, d) in enumerate(B):
    out = "" if k+1 < len(B) and B[k+1][2] < at+d else f",fade=t=out:st={d-.2:.3f}:d=0.2:alpha=1"
    f += [f"[{k+2}:v]format=yuva420p,fade=t=in:st=0:d=0.2:alpha=1{out},setpts=PTS+{round(at*30)}/30/TB[b{k}]", f"[{last}][b{k}]overlay=eof_action=pass[o{k}]"]; last = f"o{k}"
f += [f"[{last}][{len(B)+2}:v]overlay=eof_action=pass,ass={W}/c.ass:fontsdir={W}[v]"]
open(f"{W}/filter.txt", "w").write(";\n".join(f)); open(f"{W}/inputs.txt", "w").write("".join(f"-i {W}/s{50+k:02d}.mp4 " for k in range(len(B))))
print("seconds", sum(j[3] for j in jobs[:main])/30)
P
node "$D/scripts/title.cjs" "$D/edit.json" "$W/title" & T=$!
ffmpeg -v error -y -f concat -i "$W/wav.txt" -c copy "$W/nat.wav"
L=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$W/nat.wav")
"$PY" "$D/scripts/make-music.py" "$W/music.wav" "$(echo "$L+.5" | bc)"
"$PY" "$D/scripts/mix.py" "$2" "$3" "$W/nat.wav" "$W/music.wav" "$W/captions.json" "$D/edit.json" "$W/mix.wav"
"$PY" "$D/scripts/make-captions.py" "$W/captions.json" "$W/c.ass"
wait "$T"
ffmpeg -v error -y -f concat -i "$W/mp4.txt" -i "$W/mix.wav" $(cat "$W/inputs.txt") -framerate 30 -i "$W/title/%04d.png" -filter_complex_script "$W/filter.txt" -map "[v]" -map 1:a \
  -c:v libx264 -preset veryfast -crf 20 -maxrate 12M -bufsize 24M -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$4"
